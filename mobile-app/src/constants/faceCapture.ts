import { FacePoseConfig } from '../types/faceCapture';

export const FACE_POSES: FacePoseConfig[] = [
  {
    id: 'front',
    title: 'Picha 1: Wima',
    shortLabel: 'Wima',
    instruction: 'Mwanafunzi aangalie moja kwa moja kwenye camera.',
    hint: 'Weka macho sawa na camera, kichwa kisipindishwe.',
  },
  {
    id: 'left',
    title: 'Picha 2: Angalia Kushoto',
    shortLabel: 'Kushoto',
    instruction: 'Mwanafunzi ageuze uso kwenda kushoto kwake.',
    hint: 'Geuza uso upande wa kushoto lakini kichwa chote kibaki ndani ya frame.',
  },
  {
    id: 'right',
    title: 'Picha 3: Angalia Kulia',
    shortLabel: 'Kulia',
    instruction: 'Mwanafunzi ageuze uso kwenda kulia kwake.',
    hint: 'Geuza uso upande wa kulia lakini kichwa chote kibaki ndani ya frame.',
  },
  {
    id: 'up',
    title: 'Picha 4: Angalia Juu',
    shortLabel: 'Juu',
    instruction: 'Mwanafunzi anyanyue uso kidogo aangalie juu.',
    hint: 'Inua uso kidogo bila kukata paji la uso au kidevu.',
  },
  {
    id: 'eyesClosed',
    title: 'Picha 5: Fumba Macho',
    shortLabel: 'Macho yamefumba',
    instruction: 'Mwanafunzi aangalie mbele na afumbe macho yote mawili.',
    hint: 'Shikilia uso mbele, fumba macho vizuri, na kichwa chote kibaki ndani ya frame.',
  },
];
