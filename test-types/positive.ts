import { fastUUID } from '@xxvw/rapid-uuid';

const sample: string = fastUUID();
const signature: () => string = fastUUID;

export { sample, signature };
