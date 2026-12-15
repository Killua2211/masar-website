import Hero from "../components/Hero";
import TripPlanner from "../components/TripPlanner";
import Networks from "../components/Networks";
import AppPromo from "../components/AppPromo";
import CardSection from "../components/CardSection";

export default function Home() {
  return (
    <>
      <Hero />
      <div className="mt-6 md:mt-[27px]">
        <TripPlanner />
      </div>
      <Networks />
      <AppPromo />
      <CardSection />
    </>
  );
}
