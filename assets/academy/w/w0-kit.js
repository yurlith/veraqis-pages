// Shared parts of the "Quantum networks" widgets: the numbered steps of b0-kit.js and the things of live/tools-qnet.js.
import { steps as base, calm, wait } from './b0-kit.js';
import * as Q from '../live/tools-qnet.js';
export { calm, wait, Q };
export const steps = (el, o, api, make) => Q.css().then(() => base(el, o, api, make));
export const pic2 = (K, a, b) => K.mid(Q.img(a, 'w0-tool'), Q.img(b, 'w0-tool'));
