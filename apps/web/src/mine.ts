/** Ids of what this browser wrote or flagged, so it can offer the right things. */

export const listOf = (key: 'romp.myReports' | 'romp.flagged') => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
  } catch {
    return [];
  }
};

export const addTo = (key: 'romp.myReports' | 'romp.flagged', id: string) => {
  try {
    localStorage.setItem(
      key,
      JSON.stringify([...new Set([...listOf(key), id])].slice(-200)),
    );
  } catch {
    // Private windows may refuse.
  }
};
