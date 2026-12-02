import { useCallback, useEffect, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin } from 'lucide-react';

interface HospitalMapProps {
  hospitalName: string;
  alternativeName: string;
  address: string;
  mapsUrl: string;
}

interface ResolvedPlace {
  lat: number;
  lng: number;
  displayName: string;
  formattedAddress: string;
  googleMapsURI: string;
}

function HospitalMapCanvas({
  hospitalName,
  alternativeName,
  address,
  mapsUrl,
}: HospitalMapProps) {
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const [resolvedPlace, setResolvedPlace] = useState<ResolvedPlace | null>(null);
  const [lookupAttempted, setLookupAttempted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function resolveHospitalPlace() {
      if (!placesLib || !placesLib.Place?.searchByText) return;
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: `${hospitalName} ${address}`,
          fields: ['location', 'displayName', 'formattedAddress', 'googleMapsURI'],
          maxResultCount: 1,
        });
        if (!cancelled && places && places.length > 0 && places[0].location) {
          const p = places[0];
          setResolvedPlace({
            lat: p.location!.lat(),
            lng: p.location!.lng(),
            displayName: p.displayName || hospitalName,
            formattedAddress: p.formattedAddress || address,
            googleMapsURI: p.googleMapsURI || mapsUrl,
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (
          message.includes('RESOURCE_EXHAUSTED') ||
          message.includes('429') ||
          message.includes('OVER_QUERY_LIMIT')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      } finally {
        if (!cancelled) setLookupAttempted(true);
      }
    }

    resolveHospitalPlace();
    return () => {
      cancelled = true;
    };
  }, [placesLib, hospitalName, address, mapsUrl]);

  const handleCloseInfo = useCallback(() => setInfoOpen(false), []);

  if (
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="h-[380px] w-full rounded-xl border border-[#123B65]/15 bg-[#F3F8FC] flex flex-col items-center justify-center p-6 text-center">
        <MapPin className="w-8 h-8 text-[#123B65] mb-3" />
        <p className="font-semibold text-[#123B65] text-base">{hospitalName}</p>
        <p className="text-sm text-[#172B42]/75 mt-1 max-w-md">{address}</p>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#123B65] text-white text-sm font-medium hover:bg-[#0e2e4f] transition-colors"
        >
          Open in Google Maps <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    );
  }

  if (!resolvedPlace) {
    return (
      <div className="h-[380px] w-full rounded-xl border border-[#123B65]/15 bg-[#F3F8FC] flex flex-col items-center justify-center p-6 text-center">
        <MapPin className="w-8 h-8 text-[#16A6A1] mb-3" />
        <p className="font-semibold text-[#123B65] text-base">
          {lookupAttempted ? hospitalName : 'Loading Interactive Map...'}
        </p>
        <p className="text-sm text-[#172B42]/75 mt-1 max-w-md">{address}</p>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#123B65] text-white text-sm font-medium hover:bg-[#0e2e4f] transition-colors"
        >
          View Google Maps Listing <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    );
  }

  const position = { lat: resolvedPlace.lat, lng: resolvedPlace.lng };

  return (
    <div className="h-[380px] w-full rounded-xl overflow-hidden border border-[#123B65]/15 bg-[#F3F8FC]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={position}
        defaultZoom={16}
        gestureHandling="cooperative"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <AdvancedMarker
          ref={markerRef}
          position={position}
          title={resolvedPlace.displayName}
          onClick={() => setInfoOpen(true)}
        >
          <Pin background="#123B65" borderColor="#0D2B4A" glyphColor="#16A6A1" />
        </AdvancedMarker>

        {infoOpen && marker && (
          <InfoWindow anchor={marker} onCloseClick={handleCloseInfo} maxWidth={260}>
            <div className="p-1 text-[#172B42]">
              <p className="font-semibold text-sm text-[#123B65]">{hospitalName}</p>
              {alternativeName && (
                <p className="text-xs text-[#172B42]/70">{alternativeName}</p>
              )}
              <p className="text-xs text-[#172B42]/80 mt-1">{resolvedPlace.formattedAddress}</p>
              <a
                href={resolvedPlace.googleMapsURI || mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-[#16A6A1] hover:underline"
              >
                Get Directions <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
}

export function HospitalMap(props: HospitalMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div className="h-[380px] w-full rounded-xl border border-[#123B65]/15 bg-[#F3F8FC] flex flex-col items-center justify-center p-6 text-center">
        <MapPin className="w-8 h-8 text-[#123B65] mb-3" />
        <p className="font-semibold text-[#123B65] text-base">{props.hospitalName}</p>
        <p className="text-sm text-[#172B42]/75 mt-1 max-w-md">{props.address}</p>
        <a
          href={props.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#123B65] text-white text-sm font-medium hover:bg-[#0e2e4f] transition-colors"
        >
          Open in Google Maps <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={apiKey}
      libraries={['marker', 'places']}
      language="en"
      region="IN"
    >
      <HospitalMapCanvas {...props} />
    </APIProvider>
  );
}
