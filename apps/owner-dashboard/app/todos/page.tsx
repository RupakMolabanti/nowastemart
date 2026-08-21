"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "../../components/layout/PageHeader";
import { apiFetch, getAccessToken } from "../../lib/api";
import { RequireFullManager } from "../../components/billing/RequireFullManager";
import { PRESET_TODOS } from "../../lib/todos/presetTasks";

type AnyStore = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type OwnerTask = {
  id?: string;
  Id?: string;
  storeId?: string;
  StoreId?: string;
  title?: string;
  Title?: string;
  notes?: string;
  Notes?: string;
  dueDate?: string;
  DueDate?: string;
  isCompleted?: boolean;
  IsCompleted?: boolean;
  completedAtUtc?: string;
  CompletedAtUtc?: string;
  createdAtUtc?: string;
  CreatedAtUtc?: string;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

export default function TodosPage() {
  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [tasks, setTasks] = useState<OwnerTask[]>([]);
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [addingPresetId, setAddingPresetId] = useState<string | null>(null);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadStores();
  }, [token]);

  useEffect(() => {
    if (storeId) void loadTasks();
  }, [storeId, includeCompleted]);

  async function loadStores() {
    const res = await apiFetch("/api/stores");
    if (!res.ok) return;
    const json = (await res.json()) as AnyStore[];
    setStores(json);
    const first = json?.[0]?.storeId ?? json?.[0]?.StoreId;
    if (first) setStoreId(first);
  }

  async function loadTasks() {
    if (!storeId) return;
    setLoading(true);
    try {
      const res = await apiFetch(
        `/api/owner-tasks?storeId=${storeId}&includeCompleted=${includeCompleted}`
      );
      if (!res.ok) {
        setStatus(`Failed to load tasks (${res.status}).`);
        return;
      }
      setTasks((await res.json()) as OwnerTask[]);
    } finally {
      setLoading(false);
    }
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!storeId || !title.trim()) return;
    await createTask(title.trim(), notes.trim() || null, dueDate || null);
    setTitle("");
    setNotes("");
    setDueDate("");
  }

  async function createTask(taskTitle: string, taskNotes: string | null, taskDueDate: string | null = null) {
    if (!storeId || !taskTitle.trim()) return;
    setStatus("");
    const res = await apiFetch("/api/owner-tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeId,
        title: taskTitle.trim(),
        notes: taskNotes,
        dueDate: taskDueDate || null,
      }),
    });
    if (!res.ok) {
      setStatus(`Could not add task (${res.status}).`);
      return false;
    }
    setStatus("Task added.");
    await loadTasks();
    return true;
  }

  async function addPresetTask(preset: (typeof PRESET_TODOS)[number]) {
    if (!storeId) return;

    const alreadyOpen = tasks.some((task) => {
      const taskTitle = pick<string>(task as Record<string, unknown>, "title", "Title") ?? "";
      const done = pick<boolean>(task as Record<string, unknown>, "isCompleted", "IsCompleted") ?? false;
      return !done && taskTitle.toLowerCase() === preset.title.toLowerCase();
    });

    if (alreadyOpen) {
      setStatus(`"${preset.title}" is already on your open list.`);
      return;
    }

    setAddingPresetId(preset.id);
    try {
      await createTask(preset.title, preset.notes ?? null);
    } finally {
      setAddingPresetId(null);
    }
  }

  async function toggleComplete(task: OwnerTask) {
    const id = pick<string>(task as Record<string, unknown>, "id", "Id");
    if (!id) return;
    const completed = !(pick<boolean>(task as Record<string, unknown>, "isCompleted", "IsCompleted") ?? false);
    const res = await apiFetch(`/api/owner-tasks/${id}/complete?completed=${completed}`, { method: "POST" });
    if (res.ok) await loadTasks();
  }

  async function deleteTask(task: OwnerTask) {
    const id = pick<string>(task as Record<string, unknown>, "id", "Id");
    if (!id) return;
    const res = await apiFetch(`/api/owner-tasks/${id}`, { method: "DELETE" });
    if (res.ok) await loadTasks();
  }

  const openCount = tasks.filter((t) => !(pick<boolean>(t as Record<string, unknown>, "isCompleted", "IsCompleted") ?? false)).length;
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);

  function getTaskId(task: OwnerTask) {
    return pick<string>(task as Record<string, unknown>, "id", "Id") ?? "";
  }

  function isTaskDone(task: OwnerTask) {
    return pick<boolean>(task as Record<string, unknown>, "isCompleted", "IsCompleted") ?? false;
  }

  async function reorderOpenTasks(fromId: string, toId: string) {
    if (!storeId || fromId === toId) return;

    const openTasks = tasks.filter((task) => !isTaskDone(task));
    const fromIndex = openTasks.findIndex((task) => getTaskId(task) === fromId);
    const toIndex = openTasks.findIndex((task) => getTaskId(task) === toId);
    if (fromIndex < 0 || toIndex < 0) return;

    const reordered = [...openTasks];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const completedTasks = tasks.filter((task) => isTaskDone(task));
    setTasks([...reordered, ...completedTasks]);

    const res = await apiFetch("/api/owner-tasks/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeId,
        orderedTaskIds: reordered.map((task) => getTaskId(task)),
      }),
    });
    if (!res.ok) {
      setStatus(`Could not save task order (${res.status}).`);
      await loadTasks();
    }
  }

  if (!token) {
    return (
      <section>
        <h1 className="page-title">To-do list</h1>
        <p className="page-sub">Login to manage store tasks.</p>
        <Link className="btn" href="/login">Go to Login</Link>
      </section>
    );
  }

  return (
    <RequireFullManager feature="To-do">
    <section>
      <PageHeader
        badge="Store operations"
        title="To-do list"
        subtitle="Track restocks, shelf checks, and daily store tasks in one place."
      />

      <div className="grid">
        <div className="card full">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <select className="input" style={{ maxWidth: 360 }} value={storeId} onChange={(e) => setStoreId(e.target.value)}>
              <option value="">Select store</option>
              {stores.map((s) => {
                const id = s.storeId ?? s.StoreId ?? "";
                const name = s.name ?? s.Name ?? id;
                return (
                  <option key={id} value={id}>
                    {name}
                  </option>
                );
              })}
            </select>
            <label className="muted" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={includeCompleted}
                onChange={(e) => setIncludeCompleted(e.target.checked)}
              />
              Show completed
            </label>
            <span className="status-pill">{openCount} open</span>
          </div>
        </div>

        <div className="card wide">
          <h3 style={{ marginTop: 0 }}>Quick add</h3>
          <p className="muted" style={{ marginTop: 0 }}>Tap a common store task — no typing needed.</p>
          <div className="preset-todo-grid">
            {PRESET_TODOS.map((preset) => {
              const isOpen = tasks.some((task) => {
                const taskTitle = pick<string>(task as Record<string, unknown>, "title", "Title") ?? "";
                const done = pick<boolean>(task as Record<string, unknown>, "isCompleted", "IsCompleted") ?? false;
                return !done && taskTitle.toLowerCase() === preset.title.toLowerCase();
              });
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`preset-todo-chip${isOpen ? " preset-todo-chip-added" : ""}`}
                  disabled={!storeId || addingPresetId === preset.id || isOpen}
                  onClick={() => void addPresetTask(preset)}
                >
                  {addingPresetId === preset.id ? "Adding…" : isOpen ? `${preset.title} ✓` : preset.title}
                </button>
              );
            })}
          </div>
        </div>

        <div className="card wide">
          <h3 style={{ marginTop: 0 }}>Add custom task</h3>
          <form onSubmit={addTask} style={{ display: "grid", gap: 10, maxWidth: 560 }}>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title (e.g. Restock milk shelf)"
              required
            />
            <textarea
              className="input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes (optional)"
              rows={2}
            />
            <input
              className="input"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
            <button className="btn" type="submit" disabled={!storeId || !title.trim()}>
              Add to list
            </button>
          </form>
          {status ? <p className={status.includes("Failed") || status.includes("Could not") ? "error" : "success"} style={{ marginTop: 12 }}>{status}</p> : null}
        </div>

        <div className="card wide">
          <h3 style={{ marginTop: 0 }}>Tasks {loading ? "(loading…)" : `(${tasks.length})`}</h3>
          <p className="muted" style={{ marginTop: 0 }}>Drag open tasks to reorder your day.</p>
          {tasks.length === 0 ? (
            <p className="muted">No tasks yet. Add your first item above.</p>
          ) : (
            <ul className="alert-list">
              {tasks.map((task) => {
                const id = getTaskId(task);
                const taskTitle = pick<string>(task as Record<string, unknown>, "title", "Title") ?? "Task";
                const taskNotes = pick<string>(task as Record<string, unknown>, "notes", "Notes");
                const due = pick<string>(task as Record<string, unknown>, "dueDate", "DueDate");
                const done = isTaskDone(task);
                return (
                  <li
                    key={id}
                    className={`${done ? "alert-item" : "alert-item unread todo-draggable"}${dragTaskId === id ? " todo-dragging" : ""}`}
                    draggable={!done}
                    onDragStart={() => setDragTaskId(id)}
                    onDragEnd={() => setDragTaskId(null)}
                    onDragOver={(e) => {
                      if (!done) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragTaskId && !done) void reorderOpenTasks(dragTaskId, id);
                      setDragTaskId(null);
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
                      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                        {!done ? (
                          <span className="todo-drag-handle" aria-hidden title="Drag to reorder">
                            ⋮⋮
                          </span>
                        ) : null}
                        <div>
                          <strong style={{ textDecoration: done ? "line-through" : "none" }}>{taskTitle}</strong>
                          {taskNotes ? <p className="muted" style={{ margin: "4px 0" }}>{taskNotes}</p> : null}
                          {due ? <span className="muted">Due {due}</span> : null}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                        <button className="btn-secondary" type="button" onClick={() => void toggleComplete(task)}>
                          {done ? "Reopen" : "Done"}
                        </button>
                        <button className="btn-secondary" type="button" onClick={() => void deleteTask(task)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
    </RequireFullManager>
  );
}
