import {useEffect, useState} from 'react';

const getLocalTodayIso = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function BookingForm({initialRoomId}) {
  const today = getLocalTodayIso();
  const [rooms, setRooms] = useState([]);
  const [form, setForm] = useState({
    roomId: initialRoomId ? String(initialRoomId) : '1',
    owner: 'Nam',
    title: '',
    date: today,
    startTime: '09:00',
    endTime: '10:00',
    repeatWeeks: '1',
  });
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [conflictPrompt, setConflictPrompt] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/rooms').then((response) => response.json()).then(setRooms);
  }, []);

  const field = (name) => ({
    value: form[name],
    onChange: (event) => {
      setForm({...form, [name]: event.target.value});
      setMessage('');
      setIsError(false);
      setConflictPrompt(null);
    },
  });

  const submitBooking = async (skipConflicts = false) => {
    const weeks = Number(form.repeatWeeks);
    if (!form.title.trim() || !form.date || !form.startTime || !form.endTime || form.endTime <= form.startTime) {
      setIsError(true);
      setMessage('Thông tin chưa hợp lệ');
      return;
    }
    if (form.date < getLocalTodayIso()) {
      setIsError(true);
      setMessage('Không thể đặt lịch cho ngày đã qua');
      return;
    }
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 12) {
      setIsError(true);
      setMessage('Số tuần phải là số nguyên từ 1 đến 12 (1 là không lặp)');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({...form, skipConflicts}),
      });
      const result = await response.json();
      if (response.ok) {
        setConflictPrompt(null);
        setIsError(false);
        setMessage(`Đã đặt ${result.createdCount} buổi`);
        return;
      }
      if (response.status === 409 && Array.isArray(result.conflictLabels)) {
        setMessage('');
        setIsError(false);
        setConflictPrompt({
          conflictLabels: result.conflictLabels,
          availableDates: result.availableDates || [],
          allConflicted: Boolean(result.allConflicted),
        });
        return;
      }
      setConflictPrompt(null);
      setIsError(true);
      setMessage(result.error || 'Không thể đặt phòng');
    } catch {
      setConflictPrompt(null);
      setIsError(true);
      setMessage('Không kết nối được máy chủ');
    } finally {
      setSubmitting(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    await submitBooking(false);
  };

  const cancelConflictChoice = () => {
    setConflictPrompt(null);
    setIsError(false);
    setMessage('Đã hủy thao tác đặt lịch.');
  };

  return (
    <form onSubmit={submit} noValidate>
      <label>
        Phòng
        <select {...field('roomId')}>
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nội dung <input {...field('title')} />
      </label>
      <label>
        Ngày <input type="date" min={today} {...field('date')} />
      </label>
      <label>
        Từ <input type="time" {...field('startTime')} />
      </label>
      <label>
        Đến <input type="time" {...field('endTime')} />
      </label>
      <label>
        Lặp hằng tuần, số tuần (1 là không lặp)
        <input type="number" min="1" max="12" {...field('repeatWeeks')} />
      </label>
      <button type="submit" disabled={submitting}>
        Đặt phòng
      </button>

      {conflictPrompt && (
        <div className="conflict-box" role="alert">
          <p className="conflict-title">
            {conflictPrompt.allConflicted
              ? 'Tất cả các tuần bạn chọn đều đã có người đặt:'
              : 'Phòng đã có người đặt vào các ngày:'}
          </p>
          <ul className="conflict-list">
            {conflictPrompt.conflictLabels.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
          <div className="conflict-actions">
            {!conflictPrompt.allConflicted && conflictPrompt.availableDates.length > 0 && (
              <button
                type="button"
                className="btn-primary"
                disabled={submitting}
                onClick={() => submitBooking(true)}
              >
                Đặt các tuần còn trống
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              disabled={submitting}
              onClick={cancelConflictChoice}
            >
              Thôi
            </button>
          </div>
        </div>
      )}

      {message && <p className={isError ? 'error-text form-message' : 'form-message'}>{message}</p>}
    </form>
  );
}
