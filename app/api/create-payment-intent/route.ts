import { NextResponse } from "next/server";
import Stripe from "stripe";

// 初始化 Stripe (读取您的 .env.local 里的私钥)
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string, {
  apiVersion: "2023-10-16", 
});

export async function POST(request: Request) {
  try {
    const { amount } = await request.json();

    // 创建支付意向
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // Stripe 使用分为单位
      currency: "aud",
      automatic_payment_methods: {
        enabled: true,
      },
    });

    return NextResponse.json({
      clientSecret: paymentIntent.client_secret,
    });
  } catch (error: any) {
    console.error("Stripe Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}