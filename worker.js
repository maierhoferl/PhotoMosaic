import { matchTiles } from './core.js?v=6de00b11';
onmessage = ({ data: d }) => postMessage({ id: d.id, assign: matchTiles(d.cellFeat, d.photoFeat, d.cols, d.rows, d.blocks, d.seed, d.keep) });
