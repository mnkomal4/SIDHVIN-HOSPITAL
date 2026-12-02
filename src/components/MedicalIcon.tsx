import {
  Activity,
  Ambulance,
  Baby,
  Bone,
  Brain,
  Eye,
  HeartPulse,
  Microscope,
  Pill,
  Scissors,
  ShieldPlus,
  Stethoscope,
} from 'lucide-react';

export const MEDICAL_ICON_OPTIONS = [
  'Stethoscope',
  'HeartPulse',
  'Bone',
  'Baby',
  'Scissors',
  'Ambulance',
  'Microscope',
  'ShieldPlus',
  'Activity',
  'Brain',
  'Eye',
  'Pill',
] as const;

interface MedicalIconProps {
  name?: string;
  className?: string;
}

export function MedicalIcon({ name = 'Stethoscope', className = 'w-5 h-5' }: MedicalIconProps) {
  switch (name) {
    case 'HeartPulse':
      return <HeartPulse className={className} aria-hidden="true" />;
    case 'Bone':
      return <Bone className={className} aria-hidden="true" />;
    case 'Baby':
      return <Baby className={className} aria-hidden="true" />;
    case 'Scissors':
      return <Scissors className={className} aria-hidden="true" />;
    case 'Ambulance':
      return <Ambulance className={className} aria-hidden="true" />;
    case 'Microscope':
      return <Microscope className={className} aria-hidden="true" />;
    case 'ShieldPlus':
      return <ShieldPlus className={className} aria-hidden="true" />;
    case 'Activity':
      return <Activity className={className} aria-hidden="true" />;
    case 'Brain':
      return <Brain className={className} aria-hidden="true" />;
    case 'Eye':
      return <Eye className={className} aria-hidden="true" />;
    case 'Pill':
      return <Pill className={className} aria-hidden="true" />;
    default:
      return <Stethoscope className={className} aria-hidden="true" />;
  }
}
