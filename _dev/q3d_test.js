import { mount } from '/assets/academy/3d/lab3d.min.js';
const p = new URLSearchParams(location.search);
window.__lab = mount(document.getElementById('q'), { lang: p.get('lang') || 'ru', focus: p.get('focus') || 'lab' });
