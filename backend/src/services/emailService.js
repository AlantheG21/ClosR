import transporter from "../config/mail.js";

export async function sendVerificationEmail(email, code) {
  await transporter.sendMail({
    from: process.env.EMAIL_USER,
    to: email,
    subject: "ClosR Verification Code",
    text: `Your ClosR verification code is: ${code}`
  });
}

export async function sendPasswordResetEmail(email, code) {
  await transporter.sendMail({
    from: process.env.EMAIL_USER,
    to: email,
    subject: "ClosR Password Reset Code",
    text: `Your ClosR password reset code is: ${code}\n\nThis code expires in 10 minutes.`
  });
}