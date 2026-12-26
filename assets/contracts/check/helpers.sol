// SPDX-License-Identifier: MIT
// VERAQIS contract check: fixed helpers for tests on a local chain. They know nothing about any real contract:
// the test tells them what to call.
pragma solidity ^0.8.20;

/// An account that is a contract. It passes on the calls of the test, can refuse money,
/// and can call back while it is being paid.
contract Visitor {
    address public target;
    bytes public data;
    uint256 public value;
    uint256 public times;
    uint256 public worked;
    bool public refuses;

    function refuse(bool yes) external {
        refuses = yes;
    }

    function plan(address target_, uint256 value_, uint256 times_, bytes calldata data_) external {
        target = target_;
        value = value_;
        times = times_;
        data = data_;
        worked = 0;
    }

    function act(address to, uint256 amount, bytes calldata what) external payable returns (bytes memory answer) {
        bool ok;
        (ok, answer) = to.call{value: amount}(what);
        if (!ok) {
            assembly {
                revert(add(answer, 32), mload(answer))
            }
        }
    }

    receive() external payable {
        back();
    }

    fallback() external payable {
        back();
        bytes32 answer = bytes32(msg.sig); // "yes, I can hold this token"
        assembly {
            mstore(0, answer)
            return(0, 32)
        }
    }

    function back() private {
        require(!refuses, "I do not take money");
        if (times == 0 || msg.sender == address(this)) return;
        times--;
        (bool ok, ) = target.call{value: value}(data);
        if (ok) worked++;
    }
}

/// A token for tests. The mode says how it behaves: 0 honest, 1 answers "false" and moves nothing,
/// 2 keeps a tenth of every transfer, 3 tells the receiver about the transfer, 4 honest but answers nothing.
contract TestToken {
    string public name = "Test token";
    string public symbol = "TEST";
    uint8 public constant decimals = 18;
    uint256 public totalSupply;
    uint256 public mode;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 amount);
    event Approval(address indexed holder, address indexed spender, uint256 amount);

    function setMode(uint256 mode_) external {
        mode = mode_;
    }

    function give(address to, uint256 amount) external {
        balanceOf[to] += amount;
        totalSupply += amount;
        emit Transfer(address(0), to, amount);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return answer(true);
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        if (mode == 1) return false;
        move(msg.sender, to, amount);
        return answer(true);
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (mode == 1) return false;
        if (allowance[from][msg.sender] != type(uint256).max) allowance[from][msg.sender] -= amount;
        move(from, to, amount);
        return answer(true);
    }

    function move(address from, address to, uint256 amount) private {
        balanceOf[from] -= amount;
        uint256 kept = mode == 2 ? amount / 10 : 0;
        balanceOf[to] += amount - kept;
        totalSupply -= kept;
        emit Transfer(from, to, amount - kept);
        if (mode == 3 && to.code.length > 0) {
            (bool ok, ) = to.call(abi.encodeWithSignature("tokensReceived(address,uint256)", from, amount));
            ok;
        }
    }

    function answer(bool yes) private view returns (bool) {
        if (mode == 4) {
            assembly {
                return(0, 0)
            }
        }
        return yes;
    }
}

/// Answers any question with an answer that the test has prepared, for example a price.
contract Answers {
    mapping(bytes4 => bytes) public prepared;

    function prepare(bytes4 question, bytes calldata answer) external {
        prepared[question] = answer;
    }

    receive() external payable {}

    fallback() external payable {
        bytes memory answer = prepared[msg.sig];
        assembly {
            return(add(answer, 32), mload(answer))
        }
    }
}

/// Sends coins that nobody asked for. The receiver cannot refuse them.
contract ForcedCoins {
    constructor(address payable to) payable {
        selfdestruct(to);
    }
}
