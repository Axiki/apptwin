import { createTwin } from 'apptwin';

const everyone = ['viewer', 'editor'];

export const createTaskTwin = () => createTwin({
  id: 'vanilla-tasks',
  version: 1,
  roles: everyone,
  initialRole: 'viewer',
  seed: () => ({
    tasks: [
      { id: 1, title: 'Water the invented plants', done: false },
      { id: 2, title: 'Name the imaginary cat', done: true }
    ]
  }),
  routes: [
    { method: 'GET', path: '/tasks', roles: everyone, handle: ({ state }) => state.tasks },
    {
      method: 'POST', path: '/tasks', roles: ['editor'],
      handle: ({ state, body, error }) => {
        const title = typeof body?.title === 'string' ? body.title.trim() : '';
        if (!title) error(400, 'Title required');
        const task = { id: Math.max(0, ...state.tasks.map(t => t.id)) + 1, title, done: false };
        state.tasks.push(task);
        return task;
      }
    },
    {
      // AppTwin paths are exact, so the id travels in the body.
      method: 'POST', path: '/tasks/toggle', roles: ['editor'],
      handle: ({ state, body, error }) => {
        const task = state.tasks.find(t => t.id === body?.id);
        if (!task) error(404, 'Task not found');
        task.done = !task.done;
        return task;
      }
    }
  ]
});
