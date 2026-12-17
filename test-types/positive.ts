import { fastUUID } from '@replace-me/fast-uuid';

const sample: string = fastUUID();
const signature: () => string = fastUUID;

export { sample, signature };
