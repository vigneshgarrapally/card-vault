import { render, screen } from '@testing-library/react-native';
import { isValidElement, type ReactElement } from 'react';
import { KeyboardAvoidingView, ScrollView, Text } from 'react-native';

import { KeyboardForm } from '@/ui/keyboard-form';

type El = ReactElement<{
  behavior?: string;
  keyboardShouldPersistTaps?: string;
  children?: unknown;
}>;

test('pads the whole form above the keyboard and keeps taps on the fields', () => {
  const root = KeyboardForm({ children: 'Field', footer: 'Save' }) as El;
  expect(root.type).toBe(KeyboardAvoidingView);
  expect(root.props.behavior).toBe('padding');
  const [scroll, footer] = root.props.children as [El, unknown];
  expect(isValidElement(scroll) && scroll.type).toBe(ScrollView);
  expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  expect(scroll.props.children).toBe('Field');
  expect(footer).toBe('Save'); // outside the scroll, so it rises with the keyboard
});

test('renders the fields and the footer', async () => {
  await render(
    <KeyboardForm footer={<Text>Save</Text>}>
      <Text>Field</Text>
    </KeyboardForm>,
  );
  expect(screen.getByText('Field')).toBeTruthy();
  expect(screen.getByText('Save')).toBeTruthy();
});
