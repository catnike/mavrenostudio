import * as motion from './motion/motion.js';
import * as moments from './moments/moments.js';
function mount() { motion.refresh(); const main=document.querySelector('main'); if(main) moments.mountAll(main); }
window.addEventListener('portfolio:mount',mount);
window.addEventListener('portfolio:unmount',()=>moments.unmountAll(document));
// motion.js initializes itself on import. Calling refresh here would schedule
// two overlapping entrances before the font-ready promise resolves.
const main=document.querySelector('main');
if(main) moments.mountAll(main);
