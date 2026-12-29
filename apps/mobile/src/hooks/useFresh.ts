import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/** Loads each time its screen comes into view, so an answer given on another screen shows. */
export const useFresh = <T>(load: () => Promise<T>) => {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const reload = useCallback(
    () =>
      load().then((next) => {
        setData(next);
        setProblem(null);
      }),
    [load],
  );
  useFocusEffect(
    useCallback(() => {
      reload().catch((error: unknown) => {
        setProblem(
          error instanceof Error ? error.message : 'Something went wrong',
        );
      });
    }, [reload]),
  );

  return { data, problem, reload };
};
