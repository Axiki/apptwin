import { mount } from './app.js';
import { createTaskTwin } from './twin.js';

mount(document.querySelector('#app'), createTaskTwin());
