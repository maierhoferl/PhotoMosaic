import libheif from './libheif/libheif.mjs';
import { decodeHeic } from './heic.js?v=a519a446';

const lib = libheif();
onmessage = async ({ data: blob }) => {
  try {
    const { data, width, height } = await decodeHeic(await lib, new Uint8Array(await blob.arrayBuffer()));
    const bmp = await createImageBitmap(new ImageData(data, width, height));
    postMessage(bmp, [bmp]);
  } catch { postMessage(null); }
};
