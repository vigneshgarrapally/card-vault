// Bundled images resolve to an asset reference (Metro and jest-expo both handle .png).
declare module '*.png' {
  import type { ImageSourcePropType } from 'react-native';
  const source: ImageSourcePropType;
  export default source;
}
