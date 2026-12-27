import { matchTiles } from './core.js?v=46118c70';
onmessage = ({ data: d }) => postMessage({ id: d.id, assign: matchTiles(d.cellFeat, d.photoFeat, d.cols, d.rows, d.blocks, d.seed, d.keep, d.limits) });
