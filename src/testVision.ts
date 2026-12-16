// import OpenAI from "openai";
// import fs from "fs";
// import dotenv from "dotenv";

// dotenv.config();

// console.log(process.env.HF_TOKEN);

// const client = new OpenAI({
//     baseURL: "https://router.huggingface.co/v1",
//     apiKey: process.env.HF_TOKEN,
// });

// async function testVision() {
//     const base64 = fs.readFileSync("test.png", "base64");

//     const response = await client.chat.completions.create({
//         model: "Qwen/Qwen2.5-VL-7B-Instruct:hyperbolic",
//         messages: [
//             {
//                 role: "user",
//                 content: [
//                     {
//                         type: "text",
//                         text: "Read this table and return all values."
//                     },
//                     {
//                         type: "image_url",
//                         image_url: {
//                             url: `data:image/png;base64,${base64}`
//                         }
//                     }
//                 ]
//             }
//         ]
//     });

//     console.log(response.choices[0].message.content);
// }

// testVision().catch(console.error);