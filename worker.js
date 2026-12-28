import { matchTiles } from './core.js?v=93f40e03';
import { layStones } from './stones.js?v=93f40e03';
onmessage = ({ data: d }) => postMessage(d.stones ? { id: d.id, stones: layStones(d.stones) } : { id: d.id, assign: matchTiles(d.cellFeat, d.photoFeat, d.cols, d.rows, d.blocks, d.seed, d.keep, d.limits) });
