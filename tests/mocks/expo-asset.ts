export class Asset {
  static fromModule() {
    return new Asset()
  }
  static fromURI() {
    return new Asset()
  }
  async downloadAsync() {
    return this
  }
  localUri = null
  uri = ''
}

export default { Asset }
