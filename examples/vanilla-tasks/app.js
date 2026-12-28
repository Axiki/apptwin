// Connects the page to a twin. Takes the root element, so the test can use its own document.
export function mount(root, twin) {
  const document = root.ownerDocument;
  const find = selector => root.querySelector(selector);
  const [role, title, list, status] = ['#role', '#title', '#tasks', '#status'].map(find);

  function render() {
    role.value = twin.getRole();
    list.replaceChildren(...twin.get('/tasks').map(task => {
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = task.done;
      box.addEventListener('change', () => write('/tasks/toggle', { id: task.id }));
      const label = document.createElement('label');
      // append() adds the title as text, so it is never read as HTML.
      label.append(box, ' ', task.title);
      const item = document.createElement('li');
      item.append(label);
      return item;
    }));
  }

  function write(path, body) {
    try {
      twin.post(path, body);
      status.textContent = 'Saved.';
      return true;
    } catch (error) {
      status.textContent = `Rejected (${error.status}): ${error.message}`;
      // A rejected toggle leaves the box ticked on screen, so draw the saved state again.
      render();
      return false;
    }
  }

  role.addEventListener('change', () => {
    twin.setRole(role.value);
    status.textContent = `Role: ${role.value}.`;
  });
  find('#add').addEventListener('submit', event => {
    event.preventDefault();
    if (write('/tasks', { title: title.value })) title.value = '';
  });
  find('#reset').addEventListener('click', () => {
    twin.reset();
    status.textContent = 'Reset to the starting tasks.';
  });

  twin.subscribe(render);
  render();
}
