import React from 'react'

export default class ErrorBoundary extends React.Component {
  constructor(props){ super(props); this.state={error:null} }
  static getDerivedStateFromError(error){ return { error } }
  componentDidCatch(error, info){ console.error('[UI error]', error, info) }
  render(){
    if(this.state.error){
      return (
        <div style={{padding:24}}>
          <div className="heading" style={{fontSize:22, marginBottom:8}}>Something went wrong</div>
          <div className="card">
            <div className="muted" style={{marginBottom:8}}>{String(this.state.error)}</div>
            <button className="btn" onClick={()=>{ this.setState({error:null}); location.reload() }}>Reload app</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
