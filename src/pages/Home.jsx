import Hero from '../sections/Hero3D.jsx';
import AtelierTeaser from '../sections/AtelierTeaser.jsx';
import LaundryDive from '../sections/LaundryDive.jsx';
import Missing from '../sections/Missing.jsx';
import Receipts from '../sections/Receipts.jsx';
import Seam from '../components/Seam.jsx';
import useTitle from '../lib/useTitle.js';
import '../sections/home.css';

export default function Home() {
  useTitle(null);
  return (
    <>
      <Hero />
      <AtelierTeaser />
      <Seam />
      <LaundryDive />
      <Missing />
      <Receipts printer />
      <Seam />
    </>
  );
}
