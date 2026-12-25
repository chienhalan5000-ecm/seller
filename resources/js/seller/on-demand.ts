import { type ComponentType, useState } from 'react';

/**
 * A component that the browser loads when it is needed for the first time, so that a page starts with less JavaScript.
 * `load` fails without a network, and after a release that removed the file.
 */
export function useOnDemand<Props extends object>(file: () => Promise<ComponentType<Props>>) {
  const [Loaded, setLoaded] = useState<ComponentType<Props> | null>(null);
  const load = async () => {
    const component = await file();
    setLoaded(() => component);
  };
  return [Loaded, load] as const;
}

export const LOAD_FAILED = 'Chưa mở được. Hãy kiểm tra mạng rồi thử lại.';
