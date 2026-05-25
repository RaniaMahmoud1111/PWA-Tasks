const dbPromise = idb.open('todo-db', 1, upgradeDB => {
    if (!upgradeDB.objectStoreNames.contains('todos')) {
        upgradeDB.createObjectStore('todos', { keyPath: 'id' });
    }
});

const taskTitleInput = document.getElementById('taskTitle');
const taskHourInput = document.getElementById('taskHour');
const taskMinuteInput = document.getElementById('taskMinute');
const taskDaySelect = document.getElementById('taskDay');
const taskMonthSelect = document.getElementById('taskMonth');
const taskYearSelect = document.getElementById('taskYear');
const addTaskBtn = document.getElementById('addTaskBtn');
const todoList = document.getElementById('todoList');
const enableNotificationsBtn = document.getElementById('enableNotificationsBtn');
const notificationStatus = document.getElementById('notificationStatus');

function formatNumber(value) {
    return String(value).padStart(2, '0');
}

function populateDateFields() {
    for (let day = 1; day <= 31; day += 1) {
        const option = document.createElement('option');
        option.value = formatNumber(day);
        option.textContent = formatNumber(day);
        taskDaySelect.appendChild(option);
    }

    const months = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    months.forEach((name, index) => {
        const option = document.createElement('option');
        option.value = formatNumber(index + 1);
        option.textContent = name;
        taskMonthSelect.appendChild(option);
    });

    const currentYear = new Date().getFullYear();
    for (let year = currentYear; year <= currentYear + 2; year += 1) {
        const option = document.createElement('option');
        option.value = String(year);
        option.textContent = String(year);
        taskYearSelect.appendChild(option);
    }
}

function getDueISOString() {
    const day = taskDaySelect.value;
    const month = taskMonthSelect.value;
    const year = taskYearSelect.value;
    const hour = formatNumber(Math.max(0, Math.min(23, Number(taskHourInput.value))));
    const minute = formatNumber(Math.max(0, Math.min(59, Number(taskMinuteInput.value))));
    return new Date(`${year}-${month}-${day}T${hour}:${minute}:00`).toISOString();
}

function getDueLabel(dueISO) {
    const date = new Date(dueISO);
    return date.toLocaleString([], {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function renderTodos() {
    dbPromise.then(db => {
        const tx = db.transaction('todos', 'readonly');
        const store = tx.objectStore('todos');
        return store.getAll();
    }).then(tasks => {
        todoList.innerHTML = '';
        if (!tasks || tasks.length === 0) {
            todoList.innerHTML = '<div class="empty-state">No tasks yet. Add a new to-do to get started.</div>';
            return;
        }

        tasks.sort((a, b) => new Date(a.due) - new Date(b.due));
        tasks.forEach(task => {
            const item = document.createElement('div');
            item.className = `todo-item ${task.completed ? 'completed' : ''}`;

            const details = document.createElement('div');
            const title = document.createElement('h3');
            title.className = 'todo-title';
            title.textContent = task.title;
            details.appendChild(title);

            const meta = document.createElement('div');
            meta.className = 'todo-meta';
            meta.innerHTML = `
                <div><strong>Due:</strong> ${getDueLabel(task.due)}</div>
                <div><strong>Status:</strong> ${task.completed ? 'Done' : 'Pending'}</div>
            `;
            details.appendChild(meta);

            const actions = document.createElement('div');
            actions.className = 'todo-actions';

            const toggleBtn = document.createElement('button');
            toggleBtn.textContent = task.completed ? 'Undo' : 'Complete';
            toggleBtn.addEventListener('click', () => toggleTaskDone(task.id));
            actions.appendChild(toggleBtn);

            const deleteBtn = document.createElement('button');
            deleteBtn.textContent = 'Delete';
            deleteBtn.addEventListener('click', () => deleteTask(task.id));
            actions.appendChild(deleteBtn);

            item.appendChild(details);
            item.appendChild(actions);
            todoList.appendChild(item);
        });
    });
}

function addTask() {
    const title = taskTitleInput.value.trim();
    if (!title) {
        alert('Enter a title for the task.');
        taskTitleInput.focus();
        return;
    }

    const due = getDueISOString();
    const task = {
        id: `todo-${Date.now()}`,
        title,
        due,
        completed: false,
        created: new Date().toISOString()
    };

    dbPromise.then(db => {
        const tx = db.transaction('todos', 'readwrite');
        const store = tx.objectStore('todos');
        store.add(task);
        return tx.complete;
    }).then(() => {
        taskTitleInput.value = '';
        renderTodos();
        notifyTask(task);
        scheduleReminder(task);
    });
}

function toggleTaskDone(taskId) {
    dbPromise.then(db => {
        const tx = db.transaction('todos', 'readwrite');
        const store = tx.objectStore('todos');
        return store.get(taskId).then(task => {
            task.completed = !task.completed;
            return store.put(task);
        }).then(() => tx.complete);
    }).then(renderTodos);
}

function deleteTask(taskId) {
    dbPromise.then(db => {
        const tx = db.transaction('todos', 'readwrite');
        tx.objectStore('todos').delete(taskId);
        return tx.complete;
    }).then(renderTodos);
}

function updateNotificationStatus() {
    notificationStatus.textContent = Notification.permission === 'granted'
        ? 'Notifications enabled'
        : 'Notifications disabled';
}

function requestNotificationPermission() {
    if (!('Notification' in window)) {
        alert('Notifications are not supported by this browser.');
        return;
    }
    Notification.requestPermission().then(() => {
        updateNotificationStatus();
        if (Notification.permission === 'granted') {
            showBasicNotification('Reminder enabled', 'Task notifications are now enabled.');
        }
    });
}

function notifyTask(task) {
    if (Notification.permission !== 'granted') {
        return;
    }

    const title = 'Task added';
    const options = {
        body: `${task.title} due ${getDueLabel(task.due)}`,
        icon: 'https://via.placeholder.com/128/ff9800/ffffff?text=Todo',
        badge: 'https://via.placeholder.com/64/ffffff/ff6f00?text=T'
    };

    navigator.serviceWorker.ready.then(reg => {
        if (reg && reg.showNotification) {
            reg.showNotification(title, options);
        } else {
            showBasicNotification(title, options.body);
        }
    }).catch(() => {
        showBasicNotification(title, options.body);
    });
}

function showBasicNotification(title, body) {
    if (Notification.permission !== 'granted') {
        return;
    }
    new Notification(title, { body });
}

function scheduleReminder(task) {
    if (Notification.permission !== 'granted') {
        return;
    }

    const dueTime = new Date(task.due).getTime();
    const delay = dueTime - Date.now();
    if (delay > 0 && delay <= 86400000) {
        setTimeout(() => {
            if (Notification.permission === 'granted') {
                navigator.serviceWorker.ready.then(reg => {
                    if (reg && reg.showNotification) {
                        reg.showNotification('Task reminder', {
                            body: `${task.title} is due now`,
                            icon: 'https://via.placeholder.com/128/ff9800/ffffff?text=Todo'
                        });
                    } else {
                        showBasicNotification('Task reminder', `${task.title} is due now`);
                    }
                }).catch(() => {
                    showBasicNotification('Task reminder', `${task.title} is due now`);
                });
            }
        }, delay);
    }
}

function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').then(() => {
            console.log('Service worker registered');
        }).catch(err => {
            console.warn('Service worker registration failed', err);
        });
    }
}

addTaskBtn.addEventListener('click', addTask);
enableNotificationsBtn.addEventListener('click', requestNotificationPermission);

window.addEventListener('load', () => {
    populateDateFields();
    updateNotificationStatus();
    registerServiceWorker();
    renderTodos();
});
