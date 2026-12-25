// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;
/// Small contracts for testing the chain itself.
contract Counter {
    uint256 public n; address public last; event Hit(address indexed who, uint256 n);
    function hit() external { n += 1; last = msg.sender; emit Hit(msg.sender, n); }
    function fail() external { n = 999; revert("no"); }
    function spin() external { while (true) { n += 1; } }
    function clear() external { n = 0; }
    function info() external view returns (uint256, uint256, uint256, address) { return (block.chainid, block.number, block.timestamp, msg.sender); }
}
contract Leaky {
    mapping(address => uint256) public owed;
    function put() external payable { owed[msg.sender] += msg.value; }
    function take() external { uint256 v = owed[msg.sender]; (bool ok, ) = msg.sender.call{value: v}(""); require(ok); owed[msg.sender] = 0; }
}
contract Tight {
    mapping(address => uint256) public owed;
    function put() external payable { owed[msg.sender] += msg.value; }
    function take() external { uint256 v = owed[msg.sender]; owed[msg.sender] = 0; (bool ok, ) = msg.sender.call{value: v}(""); require(ok); }
}
interface IBox { function put() external payable; function take() external; }
contract Again {
    IBox box; uint256 left;
    constructor(IBox b) payable { box = b; }
    function go(uint256 times) external { left = times; box.put{value: address(this).balance}(); box.take(); }
    receive() external payable { if (left > 0) { left -= 1; box.take(); } }
}
contract Gone { constructor() payable {} function bye(address payable to) external { selfdestruct(to); } }
