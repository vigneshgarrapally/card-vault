import { Alert } from 'react-native';

/** System yes/no dialog. Resolves true on the confirm button. */
export const confirm = (title: string, message: string, ok: string) =>
  new Promise<boolean>((resolve) => {
    Alert.alert(
      title,
      message,
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => {
            resolve(false);
          },
        },
        {
          text: ok,
          style: 'destructive',
          onPress: () => {
            resolve(true);
          },
        },
      ],
      {
        cancelable: true,
        onDismiss: () => {
          resolve(false);
        },
      },
    );
  });
