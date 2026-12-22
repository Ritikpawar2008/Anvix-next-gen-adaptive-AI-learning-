import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';

function dateGroup(value) {
  const date = new Date(value);
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  if (date >= day) return 'Today';
  day.setDate(day.getDate() - 1);
  if (date >= day) return 'Yesterday';
  day.setDate(day.getDate() - 6);
  if (date >= day) return 'Previous week';
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export default function ConversationHistory({
  items,
  current,
  close,
  create,
  open,
  rename,
  remove,
  busy,
}) {
  const [search, setSearch] = useState('');
  const groups = new Map();
  for (const item of items) {
    const title = [item.title, item.topic].join(' ').toLowerCase();
    if (!title.includes(search.toLowerCase().trim())) continue;
    const key = dateGroup(item.updated_at);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return (
    <aside
      className="mentor-library"
      aria-label="Conversation history"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <header>
        <strong>Conversations</strong>
        <button onClick={close} aria-label="Close history">
          <X size={18} />
        </button>
      </header>
      <button className="mentor-dark" onClick={create} disabled={busy}>
        <Plus size={16} /> New conversation
      </button>
      <input
        type="search"
        aria-label="Search conversations"
        placeholder="Search titles and topics"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div>
        {!groups.size && <p>{items.length ? 'No matching conversations.' : 'No saved lessons yet.'}</p>}
        {[...groups].map(([date, rows]) => (
          <section key={date}>
            <h3>{date}</h3>
            {rows.map((item) => (
              <div key={item.id} aria-current={current === item.id ? 'true' : undefined}>
                <button disabled={busy} title={item.title} onClick={() => open(item)}>
                  {item.title}
                </button>
                <button disabled={busy} aria-label={'Rename ' + item.title} onClick={() => rename(item)}>
                  <Pencil size={15} />
                </button>
                <button disabled={busy} aria-label={'Delete ' + item.title} onClick={() => remove(item)}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </section>
        ))}
      </div>
    </aside>
  );
}
