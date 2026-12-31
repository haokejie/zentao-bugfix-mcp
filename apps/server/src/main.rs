mod core;
mod http;
mod mcp;

use crate::core::{Service, config::Config};
use mcp::Mcp;
use rmcp::ServiceExt;

fn main() {
    if let Err(e) = run() {
        eprintln!("zentao-bugfix-mcp: {e}");
        std::process::exit(1);
    }
}
fn run() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mode = args.first().map(String::as_str).unwrap_or("stdio");
    if args.len() > 1 {
        return Err("Expected a single subcommand".into());
    }
    match mode {
        "stdio" => tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()?
            .block_on(async {
                let cfg = Config::load(&serde_json::json!({}))?;
                let server = Mcp::Stdio(Service::new(cfg).into())
                    .serve(rmcp::transport::stdio())
                    .await?;
                server.waiting().await?;
                Ok(())
            }),
        "http" | "debug" => {
            tokio::runtime::Builder::new_multi_thread()
                .enable_all()
                .build()?
                .block_on(http::serve(mode == "debug"))?;
            Ok(())
        }
        "-V" | "--version" => {
            println!("{}", env!("CARGO_PKG_VERSION"));
            Ok(())
        }
        "-h" | "--help" => {
            println!("zentao-bugfix-mcp [stdio|http|debug]");
            Ok(())
        }
        _ => Err("Expected stdio, http or debug".into()),
    }
}
