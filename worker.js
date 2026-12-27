import { matchTiles } from './core.js?v=e5bd3b5d';
import { layStones } from './stones.js?v=e5bd3b5d';
onmessage = ({ data: d }) => postMessage(d.stones ? { id: d.id, stones: layStones(d.stones) } : { id: d.id, assign: matchTiles(d.cellFeat, d.photoFeat, d.cols, d.rows, d.blocks, d.seed, d.keep, d.limits) });
