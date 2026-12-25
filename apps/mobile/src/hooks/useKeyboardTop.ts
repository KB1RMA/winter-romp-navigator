import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** Where the open keyboard starts, from the top of the window. `null` when it is closed. */
export const useKeyboardTop = () => {
  const [top, setTop] = useState(() => Keyboard.metrics()?.screenY ?? null);

  useEffect(() => {
    const listeners = [
      Keyboard.addListener('keyboardDidShow', (event) => {
        setTop(event.endCoordinates.screenY);
      }),
      Keyboard.addListener('keyboardDidHide', () => {
        setTop(null);
      }),
    ];

    return () => {
      listeners.forEach((listener) => {
        listener.remove();
      });
    };
  }, []);

  return top;
};
