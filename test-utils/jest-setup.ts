import { configure } from '@testing-library/react-native';

// Real scrypt (N=2^17) runs in tests; on slow CI runners a screen can take over the default 1 s to appear.
configure({ asyncUtilTimeout: 5000 });
