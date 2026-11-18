import { refresh } from './motion/motion.js';

// The motion module mounts itself on the first load.
window.addEventListener('portfolio:mount', refresh);
