import { Link } from 'react-router-dom';
import { Clock, ExternalLink, MapPin, Phone } from 'lucide-react';
import { HospitalSettings } from '../types/hospital.ts';

interface FooterProps {
  settings: HospitalSettings;
  onCheckStatus: () => void;
  onBookAppointment: () => void;
}

export function Footer({ settings, onCheckStatus, onBookAppointment }: FooterProps) {
  return (
    <footer className="bg-[#123B65] text-white border-t border-[#123B65]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-10 border-b border-white/15">
          <div>
            <h2 className="font-display font-bold text-xl tracking-tight text-white">
              {settings.hospitalName}
            </h2>
            {settings.alternativeName && (
              <p className="text-sm text-white/75 mt-1">
                Also known as {settings.alternativeName}
              </p>
            )}
            <p className="text-sm text-white/80 mt-4 leading-relaxed max-w-sm">
              Dedicated 24-hour healthcare facility serving patients and families in
              Chikkaballapur with compassionate medical care.
            </p>
          </div>

          <div>
            <h3 className="font-display font-semibold text-sm text-white/95 mb-3">
              Hospital Location &amp; Hours
            </h3>
            <div className="space-y-2.5 text-sm text-white/80">
              <p className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#16A6A1] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{settings.address}</span>
              </p>
              <p className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-[#16A6A1] shrink-0" aria-hidden="true" />
                <span>{settings.operatingHours}</span>
              </p>
              {settings.phone && (
                <p className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#16A6A1] shrink-0" aria-hidden="true" />
                  <a href={`tel:${settings.phone}`} className="hover:text-white underline-offset-2 hover:underline">
                    {settings.phone}
                  </a>
                </p>
              )}
              <a
                href={settings.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#5EEAD4] hover:text-white text-sm font-medium mt-1"
              >
                View on Google Maps <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div>
            <h3 className="font-display font-semibold text-sm text-white/95 mb-3">
              Patient Links
            </h3>
            <ul className="space-y-2 text-sm text-white/80">
              <li>
                <button
                  type="button"
                  onClick={onBookAppointment}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Book Online Appointment
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onCheckStatus}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Check Appointment Status
                </button>
              </li>
              <li>
                <a href="#departments" className="hover:text-white transition-colors">
                  Medical Departments
                </a>
              </li>
              <li>
                <a href="#doctors" className="hover:text-white transition-colors">
                  Our Doctors
                </a>
              </li>
              <li>
                <a href="#contact" className="hover:text-white transition-colors">
                  Contact &amp; Emergency Info
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/70">
          <p>
            &copy; {new Date().getFullYear()} {settings.hospitalName} ({settings.alternativeName}). All rights reserved.
          </p>
          <div className="flex items-center gap-5">
            <span>Asia/Kolkata Scheduling</span>
            <span aria-hidden="true">&middot;</span>
            <Link
              to="/admin/login"
              className="text-white/75 hover:text-white transition-colors underline underline-offset-4"
            >
              Admin Entry
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
