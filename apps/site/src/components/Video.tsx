export type Recording = {
  file: string;
  poster: string;
  width: number;
  height: number;
  label: string;
};

type Props = Recording & {
  /** Only for the video at the top. The rest load when asked, to spare mobile data. */
  autoPlay?: boolean;
};

export const Video = ({ file, label, autoPlay = false, ...picture }: Props) => (
  <video
    {...picture}
    controls
    autoPlay={autoPlay}
    preload={autoPlay ? 'metadata' : 'none'}
    muted
    loop
    playsInline
    aria-label={label}
  >
    <source src={file} type="video/mp4" />
  </video>
);
