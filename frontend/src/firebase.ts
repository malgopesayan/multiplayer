import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";

export const API=(import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/,"");
export const AUTH_MODE=import.meta.env.VITE_AUTH_MODE || "local";
const config={
 apiKey:import.meta.env.VITE_FIREBASE_API_KEY,
 authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "game-fcf84.firebaseapp.com",
 projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID || "game-fcf84",
 storageBucket:import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "game-fcf84.firebasestorage.app",
 messagingSenderId:import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "296437643743",
 appId:import.meta.env.VITE_FIREBASE_APP_ID || "1:296437643743:web:7de91efcc71e26cfe9ac6a"
};
export async function getToken(name:string, resume=false):Promise<string>{
 if(AUTH_MODE==="firebase"){
   if(!config.apiKey) throw Error("Set VITE_FIREBASE_API_KEY in frontend/.env.local");
   const auth=getAuth(initializeApp(config));
   await auth.authStateReady();
   return (auth.currentUser || (await signInAnonymously(auth)).user).getIdToken();
 }
 const existing=sessionStorage.getItem("guest-token");
 if(resume && existing) return existing;
 const response=await fetch(API+"/guest",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name})});
 if(!response.ok) throw Error("Guest login failed. Check backend/auth mode.");
 const data=await response.json();
 sessionStorage.setItem("guest-token",data.token);
 return data.token;
}
