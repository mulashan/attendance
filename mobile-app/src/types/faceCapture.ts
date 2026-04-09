export type FacePoseId = 'front' | 'left' | 'right' | 'down' | 'up' | 'eyesClosed';

export type FaceCapture = {
  pose: FacePoseId;
  uri: string;
};

export type FacePoseConfig = {
  id: FacePoseId;
  title: string;
  shortLabel: string;
  instruction: string;
  hint: string;
};
