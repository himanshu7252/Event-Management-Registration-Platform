import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import LandingPageRenderer from './LandingPageRenderer.jsx';

const devices = {
  desktop: { label: 'Desktop', width: 960, Icon: Monitor },
  tablet: { label: 'Tablet', width: 720, Icon: Tablet },
  mobile: { label: 'Mobile', width: 390, Icon: Smartphone },
};

export default function LandingPreview({ event, page, imageFiles, bannerFile }) {
  const [device, setDevice] = useState(() => window.matchMedia('(max-width: 600px)').matches ? 'mobile' : 'desktop');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const viewport = useRef(null);
  const canvas = useRef(null);
  const { width } = devices[device];
  const scale = Math.min(1, (size.width || width) / width);

  useEffect(() => {
    const preview = viewport.current;
    const content = canvas.current;
    const observer = new ResizeObserver(() => {
      const width = preview.clientWidth;
      const height = content.offsetHeight;
      setSize((current) => current.width === width && current.height === height ? current : { width, height });
    });
    observer.observe(preview);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="landing-preview" aria-labelledby="landing-preview-title">
      <div className="card workspace-panel landing-preview-header">
        <h2 id="landing-preview-title">Live preview</h2>
        <div className="landing-devices" role="group" aria-label="Preview width">
          {Object.entries(devices).map(([key, { Icon, label }]) => (
            <button key={key} type="button" className="btn eventflow-secondary" aria-pressed={device === key}
              onClick={() => setDevice(key)}>
              <Icon size={16} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>
      <div className="landing-preview-viewport" ref={viewport}>
        <div className="landing-preview-frame" style={{ width: width * scale, height: size.height * scale }}>
          <div className="landing-preview-canvas" ref={canvas} style={{ width, transform: 'scale(' + scale + ')' }}>
            <LandingPageRenderer event={event} page={page} imageFiles={imageFiles} bannerFile={bannerFile} />
          </div>
        </div>
      </div>
    </section>
  );
}
