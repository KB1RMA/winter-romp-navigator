/** A file or chunk did not load: no signal, the sign-in ran out, or a new deployment replaced it. */
export const Failed = () => (
  <div className="notice" role="alert">
    <p>Something didn&apos;t load.</p>
    <button
      type="button"
      onClick={() => {
        location.reload();
      }}
    >
      Reload
    </button>
  </div>
);
