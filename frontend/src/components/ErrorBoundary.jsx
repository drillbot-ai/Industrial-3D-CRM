import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props){
    super(props);
    this.state = { error:null };
  }
  static getDerivedStateFromError(error){
    return { error };
  }
  componentDidCatch(error,info){
    console.error('UI ErrorBoundary caught:', error, info);
  }
  render(){
    if(this.state.error){
      return (
        <div style={{padding:24}}>
          <h2 style={{marginTop:0}}>UI Error</h2>
          <pre style={{whiteSpace:'pre-wrap',background:'#fee2e2',padding:12,borderRadius:8,fontSize:12}}>{String(this.state.error?.message||this.state.error)}</pre>
          <button onClick={()=>{ this.setState({error:null}); location.reload(); }} className="btn">Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}
