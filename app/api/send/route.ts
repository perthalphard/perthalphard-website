import { Resend } from 'resend';
import { NextResponse } from 'next/server';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { 
      userName, userPhone, userEmail, countryCode,
      pickup, dropoff, dateTime, vehicleType, 
      babySeats, boosterSeats, flightNumber, 
      bookingType, finalPrice, checkedBags, carryOns, distance
    } = body;

    // 邮件的精美 HTML 模板
    const emailHtml = `
      <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #1e293b; background-color: #f8fafc;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 30px; border-radius: 20px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
          <h2 style="color: #0ea5e9; border-bottom: 2px solid #e2e8f0; padding-bottom: 15px; margin-top: 0;">Booking Confirmation</h2>
          
          <div style="background: #fffbeb; padding: 20px; border-left: 4px solid #f59e0b; margin: 20px 0; border-radius: 0 10px 10px 0;">
            <p style="font-size: 12px; color: #b45309; margin: 0 0 10px 0; font-weight: bold; text-transform: uppercase;">Customer Details</p>
            <p style="margin: 5px 0;"><strong>👤 Name:</strong> ${userName}</p>
            <p style="margin: 5px 0;"><strong>📞 Phone:</strong> ${countryCode} ${userPhone}</p>
            <p style="margin: 5px 0;"><strong>✉️ Email:</strong> ${userEmail}</p>
          </div>

          <div style="margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>Service Type:</strong> <span style="color: #0284c7;">${bookingType === 'transfer' ? 'Point-to-Point' : 'Full Day Charter'}</span></p>
            <p style="margin: 5px 0;"><strong>Vehicle:</strong> ${vehicleType}</p>
          </div>

          <div style="background: #f1f5f9; padding: 20px; border-radius: 15px; margin: 20px 0;">
            <p style="margin: 0 0 10px 0;"><strong>Pickup:</strong> ${pickup}</p>
            ${dropoff && bookingType === 'transfer' ? `<p style="margin: 0 0 10px 0;"><strong>Drop-off:</strong> ${dropoff} <span style="color:#64748b; font-size: 12px;">(${distance ? distance + ' KM' : 'N/A'})</span></p>` : ''}
            <p style="margin: 0 0 10px 0;"><strong>Date & Time:</strong> ${dateTime}</p>
            <p style="margin: 0;"><strong>Flight/Charter #:</strong> ${flightNumber || 'None'}</p>
          </div>

          <div style="margin-top: 30px; padding-top: 20px; border-top: 2px solid #e2e8f0; text-align: right;">
            <span style="font-size: 14px; color: #64748b; font-weight: bold;">TOTAL PAID</span>
            <h1 style="margin: 5px 0 0 0; color: #0284c7; font-size: 40px;">$${finalPrice} <span style="font-size: 16px;">AUD</span></h1>
          </div>
        </div>
      </div>
    `;

    // 🌟 核心升级：同时发送两封邮件
    const [adminEmail, customerEmail] = await Promise.all([
      // 1. 发给您的客服邮箱 (管理员通知)
      resend.emails.send({
        from: 'Perth Alphard <booking@perthalphard.com.au>', 
        to: ['booking@perthalphard.com.au'], 
        subject: `[New Order] ${vehicleType} - ${userName}`,
        html: emailHtml,
      }),
      
      // 2. 发给客人填写的邮箱 (客户确认信)
      resend.emails.send({
        from: 'Perth Alphard <booking@perthalphard.com.au>', 
        to: [userEmail], // <--- 这里动态读取了客人填写的邮箱！
        subject: `Booking Confirmed - Perth Alphard Chauffeur`,
        html: emailHtml,
      })
    ]);

    if (adminEmail.error || customerEmail.error) {
      console.error("Resend Error:", adminEmail.error || customerEmail.error);
      return NextResponse.json({ error: "Email sending failed" }, { status: 500 });
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Server Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}