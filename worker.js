import { matchTiles } from './core.js?v=e5277496';
import { layStones } from './stones.js?v=e5277496';
onmessage = ({ data: d }) => postMessage(d.stones ? { id: d.id, stones: layStones(d.stones) } : { id: d.id, assign: matchTiles(d.cellFeat, d.photoFeat, d.cols, d.rows, d.blocks, d.seed, d.keep, d.limits) });
