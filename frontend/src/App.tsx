import { useState, useEffect } from 'react';
import axios from 'axios';

interface Ticket {
  id: number;
  title: string;
  description: string;
  status: 'new' | 'in_progress' | 'done';
  priority: 'low' | 'normal' | 'high';
  created_at: string;
  updated_at: string;
}

const API_URL = 'http://localhost:8000';

function App() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPriority, setNewPriority] = useState('normal');

  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPass, setAdminPass] = useState('');

  const fetchTickets = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '10',
        sort_by: sortBy,
        sort_order: sortOrder,
      });
      if (search) params.append('search', search);
      if (status) params.append('status', status);
      if (priority) params.append('priority', priority);

      const res = await axios.get(`${API_URL}/tickets?${params.toString()}`);
      setTickets(res.data.items);
      setTotal(res.data.pages);
    } catch (err) {
      setError('Ошибка при загрузке заявок');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [page, search, status, priority, sortBy, sortOrder]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/tickets`, {
        title: newTitle,
        description: newDesc,
        priority: newPriority
      });
      setNewTitle('');
      setNewDesc('');
      fetchTickets();
    } catch (err: any) {
      setError(err.response?.data?.detail?.[0]?.msg || 'Ошибка создания');
    }
  };

  const handleChangeStatus = async (id: number, newStatus: string) => {
    try {
      await axios.patch(`${API_URL}/tickets/${id}/status`, { status: newStatus });
      fetchTickets();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Ошибка изменения статуса');
    }
  };

  const handleDelete = async (id: number) => {
    if (!isAdmin) return alert('Нужны права админа!');
    try {
      const auth = btoa(`admin:${adminPass}`);
      await axios.delete(`${API_URL}/tickets/${id}`, {
        headers: { Authorization: `Basic ${auth}` }
      });
      fetchTickets();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Ошибка удаления (проверьте пароль)');
      if (err.response?.status === 401) setIsAdmin(false);
    }
  };

  return (
    <div style={{ padding: '20px', fontFamily: 'sans-serif' }}>
      <h1>Учет внутренних заявок</h1>
      
      {}
      <div style={{ marginBottom: '20px', padding: '10px', background: '#f0f0f0' }}>
        {isAdmin ? (
          <span>Вы вошли как Админ <button onClick={() => setIsAdmin(false)}>Выйти</button></span>
        ) : (
          <div>
            Логин админа: admin | Пароль: 
            <input type="password" value={adminPass} onChange={e => setAdminPass(e.target.value)} />
            <button onClick={() => setIsAdmin(true)}>Войти</button>
          </div>
        )}
      </div>

      {}
      <form onSubmit={handleCreate} style={{ marginBottom: '20px', border: '1px solid #ccc', padding: '10px' }}>
        <h3>Новая заявка</h3>
        <input required minLength={3} maxLength={120} placeholder="Название (от 3 до 120 симв.)" value={newTitle} onChange={e => setNewTitle(e.target.value)} style={{ display: 'block', margin: '5px 0' }} />
        <textarea maxLength={1000} placeholder="Описание" value={newDesc} onChange={e => setNewDesc(e.target.value)} style={{ display: 'block', margin: '5px 0' }} />
        <select value={newPriority} onChange={e => setNewPriority(e.target.value)} style={{ display: 'block', margin: '5px 0' }}>
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
        </select>
        <button type="submit">Создать</button>
      </form>

      {}
      <div style={{ marginBottom: '20px', display: 'flex', gap: '10px' }}>
        <input placeholder="Поиск (title, desc)..." value={search} onChange={e => {setSearch(e.target.value); setPage(1)}} />
        <select value={status} onChange={e => {setStatus(e.target.value); setPage(1)}}>
          <option value="">Все статусы</option>
          <option value="new">New</option>
          <option value="in_progress">In Progress</option>
          <option value="done">Done</option>
        </select>
        <select value={priority} onChange={e => {setPriority(e.target.value); setPage(1)}}>
          <option value="">Все приоритеты</option>
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
        </select>
        <select value={sortBy} onChange={e => setSortBy(e.target.value)}>
          <option value="created_at">Сорт: Дата создания</option>
          <option value="priority">Сорт: Приоритет</option>
        </select>
        <select value={sortOrder} onChange={e => setSortOrder(e.target.value)}>
          <option value="desc">По убыванию</option>
          <option value="asc">По возрастанию</option>
        </select>
      </div>

      {}
      {error && <div style={{ color: 'red' }}>{error}</div>}
      {loading && <div>Загрузка...</div>}
      {!loading && tickets.length === 0 && <div>Список пуст</div>}

      {}
      {!loading && tickets.length > 0 && (
        <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }} border={1}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Название / Описание</th>
              <th>Приоритет</th>
              <th>Статус</th>
              <th>Даты</th>
              <th>Действия</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map(t => (
              <tr key={t.id} style={{ background: t.status === 'done' ? '#e0ffd4' : 'transparent' }}>
                <td>{t.id}</td>
                <td>
                  <strong>{t.title}</strong>
                  <div style={{ fontSize: '12px', color: '#666' }}>{t.description}</div>
                </td>
                <td>{t.priority}</td>
                <td>
                  <select 
                    value={t.status} 
                    onChange={e => handleChangeStatus(t.id, e.target.value)}
                    disabled={t.status === 'done'}
                  >
                    <option value="new">New</option>
                    <option value="in_progress">In Progress</option>
                    <option value="done">Done</option>
                  </select>
                </td>
                <td style={{ fontSize: '12px' }}>
                  Создан: {new Date(t.created_at).toLocaleString()}<br/>
                  Обновлен: {new Date(t.updated_at).toLocaleString()}
                </td>
                <td>
                  {isAdmin && (
                    <button 
                      onClick={() => handleDelete(t.id)} 
                      disabled={t.status === 'done'}
                    >
                      Удалить
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {}
      <div style={{ marginTop: '20px' }}>
        <button disabled={page === 1} onClick={() => setPage(p => p - 1)}>Назад</button>
        <span style={{ margin: '0 10px' }}>Страница {page} из {total || 1}</span>
        <button disabled={page >= total} onClick={() => setPage(p => p + 1)}>Вперед</button>
      </div>
    </div>
  );
}

export default App;