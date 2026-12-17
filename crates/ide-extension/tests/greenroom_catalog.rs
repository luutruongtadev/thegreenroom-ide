use ide_extension::{
    Manifest,
    package::{Index, package_digest, unpack},
};
use std::{fs, path::Path};

#[test]
fn shipped_spring_importer_matches_the_marketplace_and_build() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let market = root.join("marketplace");
    let index: Index = serde_json::from_slice(&fs::read(market.join("index.json")).unwrap()).unwrap();
    let plugin = root.join("plugins/spring-repos");
    let manifest = Manifest::load(&plugin).unwrap();
    let entry = index.plugins.iter().find(|e| e.id == manifest.id && e.version == manifest.version).unwrap();
    assert!(entry.compatible());
    let temp = tempfile::tempdir().unwrap();
    let package = unpack(&market.join(&entry.download), temp.path()).unwrap();
    let files = [manifest.wasm.unwrap()];
    let digest = package_digest(temp.path(), &files).unwrap();
    assert_eq!(digest, entry.digest);
    assert_eq!(digest, package_digest(&plugin, &files).unwrap());
    assert_eq!(index.verify(&package.signature.unwrap(), &entry.id, &entry.version, &digest).unwrap(), entry.publisher);
}
