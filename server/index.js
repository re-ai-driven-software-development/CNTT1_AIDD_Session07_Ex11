import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {db} from './db.js';

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

const send = (response, status, body) => {
  response.writeHead(status, {'content-type': 'application/json; charset=utf-8'});
  response.end(JSON.stringify(body));
};

const getLocalTodayIso = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addDays = (isoDate, days) => {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

const formatVietnameseDate = (isoDate) => {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const weekday = WEEKDAYS[date.getDay()];
  return `${weekday}, ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
};

const isValidIsoDate = (isoDate) => {
  if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [year, month, day] = isoDate.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.toISOString().slice(0, 10) === isoDate;
};

const readJson = async (request) => {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return JSON.parse(raw);
};

const BOOKING_SELECT = `
  SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title,
         b.date, b.start_time AS startTime, b.end_time AS endTime, b.series_id AS seriesId
  FROM bookings b
  JOIN rooms r ON r.id = b.room_id
`;

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/rooms') {
    return send(response, 200, db.prepare('SELECT * FROM rooms').all());
  }
  if (request.method === 'GET' && url.pathname === '/api/bookings') {
    const owner = url.searchParams.get('owner');
    const baseQuery = `${BOOKING_SELECT} WHERE b.cancelled_at IS NULL`;
    const rows = owner
      ? db.prepare(`${baseQuery} AND b.owner = ? ORDER BY b.date ASC, b.start_time ASC`).all(owner)
      : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC`).all();
    return send(response, 200, rows);
  }
  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {
      roomId,
      owner,
      title,
      date,
      startTime,
      endTime,
      repeatWeeks = 1,
      skipConflicts = false,
    } = body || {};
    const cleanOwner = typeof owner === 'string' ? owner.trim() : '';
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (!roomId || !cleanOwner || !cleanTitle || !isValidIsoDate(date) || !startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    if (date < getLocalTodayIso()) {
      return send(response, 400, {error: 'Không thể đặt lịch cho ngày đã qua'});
    }
    const weeks = Number(repeatWeeks);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 12) {
      return send(response, 400, {error: 'Số tuần phải là số nguyên từ 1 đến 12 (1 là không lặp)'});
    }
    const dates = Array.from({length: weeks}, (_, index) => addDays(date, index * 7));
    const findClash = db.prepare(
      'SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND start_time < ? AND end_time > ?',
    );
    const conflicts = [];
    const availableDates = [];
    for (const day of dates) {
      if (findClash.get(roomId, day, endTime, startTime)) {
        conflicts.push(day);
      } else {
        availableDates.push(day);
      }
    }

    if (conflicts.length > 0) {
      const conflictLabels = conflicts.map(formatVietnameseDate);
      const allConflicted = availableDates.length === 0;
      if (!skipConflicts || allConflicted) {
        const error = allConflicted
          ? `Tất cả các tuần đều đã có người đặt (${conflictLabels.join('; ')})`
          : `Phòng đã có người đặt vào các ngày: ${conflictLabels.join('; ')}`;
        return send(response, 409, {
          error,
          conflicts,
          conflictLabels,
          availableDates,
          allConflicted,
        });
      }
    }

    const targetDates = conflicts.length > 0 ? availableDates : dates;
    const seriesId = targetDates.length >= 2 ? randomUUID() : null;
    const addBooking = db.prepare(
      'INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, series_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    db.exec('BEGIN');
    try {
      for (const day of targetDates) {
        addBooking.run(roomId, cleanOwner, cleanTitle, day, startTime, endTime, seriesId);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return send(response, 201, {ok: true, createdCount: targetDates.length, seriesId});
  }
  const cancelMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if (request.method === 'PATCH' && cancelMatch) {
    const id = Number(cancelMatch[1]);
    const current = db
      .prepare('SELECT id, date, series_id FROM bookings WHERE id = ? AND cancelled_at IS NULL')
      .get(id);
    if (!current) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    const cancelFollowing = url.searchParams.get('scope') === 'following' && current.series_id;
    const nowIso = new Date().toISOString();
    const result = cancelFollowing
      ? db
          .prepare('UPDATE bookings SET cancelled_at = ? WHERE series_id = ? AND date >= ? AND cancelled_at IS NULL')
          .run(nowIso, current.series_id, current.date)
      : db
          .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
          .run(nowIso, id);
    if (result.changes === 0) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    return send(response, 200, {ok: true});
  }
  const rescheduleMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/reschedule$/);
  if (request.method === 'PATCH' && rescheduleMatch) {
    const id = Number(rescheduleMatch[1]);
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {startTime, endTime} = body || {};
    if (!startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const existing = db
      .prepare('SELECT id, room_id, owner, title, date, series_id FROM bookings WHERE id = ? AND cancelled_at IS NULL')
      .get(id);
    if (!existing) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    if (existing.date < getLocalTodayIso()) {
      return send(response, 400, {error: 'Không thể đổi giờ buổi đã qua'});
    }
    const clash = db
      .prepare('SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND id != ? AND start_time < ? AND end_time > ?')
      .get(existing.room_id, existing.date, id, endTime, startTime);
    if (clash) {
      return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    }
    let newId;
    db.exec('BEGIN');
    try {
      const updated = db
        .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
        .run(new Date().toISOString(), id);
      if (updated.changes === 0) {
        db.exec('ROLLBACK');
        return send(response, 404, {error: 'Không tìm thấy'});
      }
      const inserted = db
        .prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, series_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(existing.room_id, existing.owner, existing.title, existing.date, startTime, endTime, existing.series_id);
      newId = Number(inserted.lastInsertRowid);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    const booking = db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(newId);
    return send(response, 200, {ok: true, booking});
  }
  return send(response, 404, {error: 'Không tìm thấy'});
}).listen(5191, () => console.log('API: http://localhost:5191'));
