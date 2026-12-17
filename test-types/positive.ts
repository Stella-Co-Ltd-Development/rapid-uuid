import { v4 } from '@xxvw/rapid-uuid';

const sample: string = v4();
const signature: () => string = v4;

export { sample, signature };
