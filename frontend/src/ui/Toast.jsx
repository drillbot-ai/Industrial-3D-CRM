import React from "react";
export default function Toast({text}){ return <div style={{
  position:"fixed",right:16,bottom:16,background:"#000",color:"#fff",
  padding:"10px 14px",borderRadius:12,opacity:.9
}}>{text}</div> }
