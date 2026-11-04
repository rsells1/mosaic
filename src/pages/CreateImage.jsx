import { useState } from 'react';
import Stepper from '@/components/Stepper';
import ModeSwitch from '@/components/create/ModeSwitch';
import StepProduct from '@/components/create/StepProduct';
import ImageStyleStep from '@/components/create-image/ImageStyleStep';
import ImageAdResult from '@/components/create-image/ImageAdResult';

const STEPS = ['Product', 'Creator & text', 'Image'];

export default function CreateImage() {
  const [step, setStep] = useState(1);
  const [product, setProduct] = useState(null);
  const [adId, setAdId] = useState('');

  const activeStep = !product ? 1 : step;

  return (
    <div className="mx-auto max-w-[920px]">
      <ModeSwitch mode="image" />
      <div className="mt-5">
        <Stepper step={activeStep} steps={STEPS} />
      </div>
      <div className="mt-6 rounded-panel border border-line bg-raised p-5 md:p-8 lg:p-10">
        {activeStep === 1 ? (
          <StepProduct product={product} onProduct={setProduct} onNext={() => setStep(2)} />
        ) : null}

        {activeStep === 2 ? (
          <ImageStyleStep
            product={product}
            onBack={() => setStep(1)}
            onDone={(id) => {
              setAdId(id);
              setStep(3);
            }}
          />
        ) : null}

        {activeStep === 3 ? (
          <ImageAdResult adId={adId} onBack={() => setStep(2)} />
        ) : null}
      </div>
    </div>
  );
}