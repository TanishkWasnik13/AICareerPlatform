import React from 'react';
import Navbar from '../components/Navbar/Navbar';
import Hero from '../components/Hero/Hero';
import Features from '../components/Features/Features';
import HowItWorks from '../components/HowItWorks/HowItWorks';
import CareerTwin from '../components/CareerTwin/CareerTwin';
import Stats from '../components/Stats/Stats';
import Testimonials from '../components/Testimonials/Testimonials';
import CTA from '../components/CTA/CTA';
import Footer from '../components/Footer/Footer';
import StarField from '../components/common/StarField';

const LandingPage = () => {
  return (
    <>
      <StarField count={90} />
      <Navbar />
      <Hero />
      <Stats />
      <Features />
      <HowItWorks />
      <CareerTwin />
      <Testimonials />
      <CTA />
      <Footer />
    </>
  );
};

export default LandingPage;
