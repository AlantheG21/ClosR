import transporter from "../config/mail.js";

export async function sendVerificationEmail(email, code) {
  await transporter.sendMail({
    from: process.env.EMAIL_USER,
    to: email,
    subject: "ClosR Verification Code",
    text: `Your ClosR verification code is: ${code}`
  });
}