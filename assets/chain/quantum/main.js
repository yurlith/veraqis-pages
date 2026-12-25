// Starts the scenes of /chain/quantum/. Each entry: id of the placeholder in the page → function that fills it.
import { mount as hero } from './hero.js';
import { mount as keyScene } from './s1-key.js';
import { mount as shorScene } from './s2-shor.js';
import { mount as raceScene } from './s3-race.js';
import { exposed, grover } from './s4-exposed.js';
import { price, broken, plan } from './s5-defence.js';

const SCENES = { 'qk-hero': hero, 'qk-key': keyScene, 'qk-shor': shorScene, 'qk-race': raceScene, 'qk-exposed': exposed, 'qk-grover': grover, 'qk-price': price, 'qk-broken': broken, 'qk-plan': plan };
for (const [id, start] of Object.entries(SCENES)) {
  const el = document.getElementById(id);
  if (el) { el.querySelector('noscript')?.remove(); start(el); }
}
