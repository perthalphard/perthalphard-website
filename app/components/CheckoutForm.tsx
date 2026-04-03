'use client';

import React, { useState } from "react";
import { PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";

export default function CheckoutForm({ amount, onSuccess, lang }: { amount: number, onSuccess: () => void, lang: 'en' | 'zh' }) {
  const stripe = useStripe();
  const elements = useElements();
  const [message, setMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setIsLoading(true);

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required", // 付款后不跳走，留在咱们的网站
    });

    if (error) {
      setMessage(error.message ?? (lang === 'en' ? "Payment failed." : "支付失败，请重试。"));
      setIsLoading(false);
    } else if (paymentIntent && paymentIntent.status === "succeeded") {
      onSuccess(); // 支付成功，通知主页面进入下一步
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm mt-6">
      <PaymentElement />
      {message && <div className="text-red-500 text-sm font-bold text-center">{message}</div>}
      <button
        disabled={isLoading || !stripe || !elements}
        className={`w-full text-white font-black py-5 rounded-[1.5rem] shadow-lg text-xl transition-all ${
          isLoading || !stripe || !elements ? "bg-slate-300" : "bg-sky-500 hover:bg-sky-600"
        }`}
      >
        {isLoading ? (lang === 'en' ? "Processing..." : "处理中...") : (lang === 'en' ? `Pay $${amount} AUD` : `确认支付 $${amount} AUD`)}
      </button>
    </form>
  );
}